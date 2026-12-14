<?php
/**
 * Registers the built-in free field types on `init`.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes;
use Blakol\Configurator\FieldTypes\Free\CheckboxField;
use Blakol\Configurator\FieldTypes\Free\CheckboxGroupField;
use Blakol\Configurator\FieldTypes\Free\DateField;
use Blakol\Configurator\FieldTypes\Free\EmailField;
use Blakol\Configurator\FieldTypes\Free\FileUploadField;
use Blakol\Configurator\FieldTypes\Free\HtmlField;
use Blakol\Configurator\FieldTypes\Free\NumberField;
use Blakol\Configurator\FieldTypes\Free\RadioField;
use Blakol\Configurator\FieldTypes\Free\SelectField;
use Blakol\Configurator\FieldTypes\Free\SeparatorField;
use Blakol\Configurator\FieldTypes\Free\TelephoneField;
use Blakol\Configurator\FieldTypes\Free\TextField;
use Blakol\Configurator\FieldTypes\Free\TextareaField;
defined( 'ABSPATH' ) || exit;
final class BuiltinRegistrar {
	private const INIT_PRIORITY = 5;
	private Registry $registry;
	public function __construct( Registry $registry ) {
		$this->registry = $registry;
	}
	public function register(): void {
		add_action( 'init', [ $this, 'register_all' ], self::INIT_PRIORITY );
	}
	public function register_all(): void {
		$this->registry->register( new TextField() );
		$this->registry->register( new TextareaField() );
		$this->registry->register( new NumberField() );
		$this->registry->register( new EmailField() );
		$this->registry->register( new SelectField() );
		$this->registry->register( new TelephoneField() );
		$this->registry->register( new RadioField() );
		$this->registry->register( new CheckboxField() );
		$this->registry->register( new CheckboxGroupField() );
		$this->registry->register( new DateField() );
		$this->registry->register( new FileUploadField() );
		$this->registry->register( new HtmlField() );
		$this->registry->register( new SeparatorField() );
	}
}
